package com.guoyu.english.report.infrastructure;

import java.time.LocalDate;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

/** 周月报直接读取已有学习投影。 */
@Mapper
public interface ParentLearningReportMapper {

    @Select("""
            SELECT count(*) FROM book_first_completion
            WHERE child_id = #{childId} AND learning_day BETWEEN #{start} AND #{end}
            """)
    long countFirstReadBooks(@Param("childId") long childId, @Param("start") LocalDate start,
                             @Param("end") LocalDate end);

    @Select("SELECT count(*) FROM lexeme_familiarity WHERE child_id = #{childId} AND familiar")
    long countFamiliarWords(@Param("childId") long childId);
}
